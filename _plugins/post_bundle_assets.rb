# frozen_string_literal: true

require "addressable/uri"
require "nokogiri"
require "uri"

module ResearchNotes
  # Keep attachments beside their post in the source, and publish them as raw files.
  class PostBundleFile < Jekyll::StaticFile
    def initialize(site, source_path, output_path)
      super(site, site.source, File.dirname(output_path), File.basename(output_path))
      @source_path = source_path
    end

    def path
      @source_path
    end
  end

  class PostBundleAssets < Jekyll::Generator
    priority :lowest

    ASSET_FOLDERS = %w[images code files].freeze

    def self.bundle_name(post)
      name = File.basename(post.path, File.extname(post.path))
      return unless name.match?(/\A\d{4}-\d{2}-\d{2}-.+\z/)
      return unless post.relative_path == "_posts/#{name}/#{File.basename(post.path)}"

      posts_dir = File.join(post.site.source, "_posts")
      return if [posts_dir, File.join(posts_dir, name), post.path].any? { |path| File.symlink?(path) }

      name
    end

    def generate(site)
      destinations = output_destinations(site)

      site.posts.docs.each do |post|
        bundle_name = self.class.bundle_name(post)
        next unless bundle_name

        bundle_dir = File.join(site.source, "_posts", bundle_name)
        post.data["asset_dir"] = "/assets/posts/#{bundle_name}"

        ASSET_FOLDERS.each do |folder|
          each_asset(File.join(bundle_dir, folder)) do |source_path|
            relative_path = source_path.delete_prefix("#{bundle_dir}/")
            output_path = "#{post.data['asset_dir']}/#{relative_path}"
            asset = PostBundleFile.new(site, source_path, output_path)
            destination = File.expand_path(asset.destination(site.dest))
            collision = destinations.find do |existing, _source|
              existing == destination || existing.start_with?("#{destination}/") ||
                destination.start_with?("#{existing}/")
            end

            if collision
              raise Jekyll::Errors::FatalException,
                    "Post bundle asset #{source_path} conflicts with #{collision.last} at #{output_path}"
            end

            destinations[destination] = source_path
            site.static_files << asset
          end
        end
      end
    end

    private

    def output_destinations(site)
      documents = site.collections.values.flat_map(&:docs)
      (site.static_files + site.pages + documents).each_with_object({}) do |item, outputs|
        next if item.respond_to?(:write?) && !item.write?

        outputs[File.expand_path(item.destination(site.dest))] = item.path
      end
    end

    def each_asset(directory, &block)
      return if File.symlink?(directory) || !File.directory?(directory)

      Dir.children(directory).sort.each do |name|
        next if name.start_with?(".")

        path = File.join(directory, name)
        next if File.symlink?(path)

        if File.directory?(path)
          each_asset(path, &block)
        elsif File.file?(path)
          yield path
        end
      end
    end
  end

  # Markdown editors can keep portable links such as images/diagram.png in source.
  # Only rendered HTML gets the public asset prefix; existing Liquid helpers still work.
  module PostBundleLinks
    # CSS :only-child also matches an inline icon surrounded by plain text.
    # Only widen standalone CMS images that have no custom sizing or class.
    def self.standalone?(node)
      node.parent.children.all? { |sibling| sibling == node || (sibling.text? && sibling.text.strip.empty?) }
    end

    # Sveltia can place a figure directly after paragraph text. In that
    # position Kramdown escapes the caption tags as text. Restore just the
    # wrapper for a post image, keeping the caption itself plain text.
    def self.restore_caption(media)
      text = media.next_sibling
      return unless text&.text? && text == media.parent.children.last

      match = text.content.match(%r{\A\s*<figcaption>(.*?)</figcaption>\s*\z}m)
      return unless match

      caption = Nokogiri::XML::Node.new("figcaption", media.document)
      caption.content = match[1]
      text.replace(caption)
    end

    # Kramdown can leave an empty paragraph when a figure follows prose.
    def self.next_figure(figure)
      node = figure.next_sibling
      while node && (node.comment? || (node.text? && node.text.strip.empty?) ||
                     (node.name == "p" && node.children.empty? && node.attributes.empty?))
        node = node.next_sibling
      end
      node if node&.name == "figure"
    end

    # Keep the original captions in Markdown. In a complete row only its
    # first figure can opt in to a single, plain-text caption for the group.
    def self.add_group_caption(row, figures)
      encoded = figures.first["data-notes-caption"].to_s[/\Agroup:(.*)\z/m, 1]
      return if encoded.nil? || encoded.match?(/%(?![0-9a-f]{2})/i)

      text = URI::DEFAULT_PARSER.unescape(encoded)
      return unless text.valid_encoding? && !text.include?("\0")

      figures.each do |figure|
        # Non-bundle images can also have escaped captions after prose.
        media = figure.element_children.first
        restore_caption(media) if media && %w[img a].include?(media.name)
        figure.xpath("./figcaption").remove
      end
      return if text.strip.empty?

      group = Nokogiri::XML::Node.new("figure", row.document)
      group["class"] = "notes-figure-group"
      caption = Nokogiri::XML::Node.new("figcaption", row.document)
      caption["class"] = "notes-group-caption"
      # HTML minification collapses literal line breaks. Keep each line
      # plain text, even when it contains what looks like HTML.
      text.split(/\r\n?|\n/, -1).each_with_index do |line, index|
        caption.add_child(Nokogiri::XML::Node.new("br", row.document)) unless index.zero?
        caption.add_child(Nokogiri::XML::Text.new(line, row.document))
      end
      row.add_previous_sibling(group)
      group.add_child(row)
      group.add_child(caption)
    end

    # Explicit middle columns extend an existing left/right pair. Only wrap
    # complete rows, so deleting a figure cannot pull in a neighboring row.
    def self.group_figures(tree)
      changed = false
      tree.css("figure.notes-figure-left").each do |left|
        next if left.ancestors.any? { |a| %w[pre code].include?(a.name) || a.classes.include?("notes-figure-row") }

        figures = [left]
        following = next_figure(left)
        while following&.classes&.include?("notes-figure-middle")
          figures << following
          following = next_figure(following)
        end
        next unless following&.classes&.include?("notes-figure-right")

        figures << following
        widths = figures.map { |fig| fig["style"].to_s[/\Awidth:\s*([1-9]\d?(?:\.\d{1,2})?)%;?\z/, 1] }
        next unless widths.all? && widths.sum(&:to_r) == 100

        row = Nokogiri::XML::Node.new("div", tree.document)
        row["class"] = "notes-figure-row"
        row["style"] = "--notes-gaps: #{figures.length - 1}" if figures.length > 2
        left.add_previous_sibling(row)
        figures.each { |figure| row.add_child(figure) }
        add_group_caption(row, figures)
        changed = true
      end
      # Inactive group captions and incomplete rows are editor state only.
      tree.css("figure[data-notes-caption]").each do |figure|
        next if figure.ancestors.any? { |a| %w[pre code].include?(a.name) }

        figure.remove_attribute("data-notes-caption")
        changed = true
      end
      changed
    end

    def self.rewrite(html, prefix)
      return html unless html.is_a?(String)

      tree = if html.match?(/<html(?:\s|>)/i)
               Nokogiri::HTML5.parse(html)
             else
               Nokogiri::HTML5.fragment(html)
             end
      changed = false
      tree.css("img[src], a[href]").each do |element|
        next if element.ancestors.any? { |ancestor| %w[pre code].include?(ancestor.name) }

        attribute = element.name == "img" ? "src" : "href"
        relative = element[attribute].sub(/\A\.\//, "")
        next unless relative.match?(%r{\A(?:images|code|files)/})

        path = URI::DEFAULT_PARSER.unescape(relative.split(/[?#]/, 2).first)
        if !path.valid_encoding? || path.include?("\\") || path.match?(/[\x00-\x1f\x7f]/) ||
           path.split("/").any? { |segment| segment == "." || segment == ".." }
          raise Jekyll::Errors::FatalException, "Invalid post bundle asset path: #{element[attribute]}"
        end

        element[attribute] = Addressable::URI.parse("#{prefix}/#{relative}").normalize.to_s
        if element.name == "img"
          media = element.parent.name == "a" && standalone?(element) ? element.parent : element
          figure = media.parent.name == "figure"
          restore_caption(media) if figure
          block = figure || (media.parent.name == "p" && standalone?(media))
          if block && %w[class width height style].none? { |attr| element.key?(attr) }
            element.add_class("post-figure-image")
          end
          element.add_class("img-fluid")
          element["data-zoomable"] = "true"
          element["loading"] ||= "lazy"
        end
        changed = true
      end
      changed = true if group_figures(tree)
      changed ? tree.to_html : html
    end

    def self.apply(post)
      name = PostBundleAssets.bundle_name(post)
      return unless name && post.data["asset_dir"] == "/assets/posts/#{name}"

      prefix = post.site.config["baseurl"].to_s.chomp("/") + post.data["asset_dir"]
      post.content = rewrite(post.content, prefix)
      post.output = rewrite(post.output, prefix)
      # Jekyll::Excerpt does not trigger document hooks of its own.
      excerpt = post.data["excerpt"]
      excerpt.output = rewrite(excerpt.output, prefix) if excerpt.is_a?(Jekyll::Excerpt)
    end
  end
end

Jekyll::Hooks.register :posts, :post_render do |post|
  ResearchNotes::PostBundleLinks.apply(post)
end
