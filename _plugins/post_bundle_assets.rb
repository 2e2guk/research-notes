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
          element["class"] = (element["class"].to_s.split + ["img-fluid"]).uniq.join(" ")
          element["data-zoomable"] = "true"
          element["loading"] ||= "lazy"
        end
        changed = true
      end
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
